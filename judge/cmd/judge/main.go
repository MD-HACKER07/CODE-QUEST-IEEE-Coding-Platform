package main

import (
	"context"
	"encoding/json"
	"log"
	"os"
	"os/signal"
	"strconv"
	"sync"
	"syscall"
	"time"

	"codequest/judge/internal/runner"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
)

const submissionQueueKey = "cq:submissions"

type job struct {
	SubmissionID string `json:"submission_id"`
}

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	dsn := postgresDSN()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		log.Fatalf("db connect: %v", err)
	}
	defer pool.Close()

	rdb := redis.NewClient(&redis.Options{Addr: env("REDIS_ADDR", "redis:6379")})
	defer rdb.Close()

	concurrency := envInt("JUDGE_CONCURRENCY", 16)
	lim := runner.DefaultLimits()
	log.Printf("judge starting: concurrency=%d cpu=%.1fs wall=%ds mem=%dMB",
		concurrency, lim.CPUSeconds, lim.WallSeconds, lim.MemoryMB)

	// Bounded worker pool. BRPOP feeds a channel; workers process concurrently.
	jobs := make(chan string, concurrency*2)
	var wg sync.WaitGroup
	for i := 0; i < concurrency; i++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			for subID := range jobs {
				process(ctx, pool, subID, lim)
			}
		}(i)
	}

	// Dispatcher: block-pop jobs from Redis.
	for {
		select {
		case <-ctx.Done():
			close(jobs)
			wg.Wait()
			log.Println("judge shut down cleanly")
			return
		default:
		}
		res, err := rdb.BRPop(ctx, 2*time.Second, submissionQueueKey).Result()
		if err == redis.Nil || err == context.Canceled {
			continue
		}
		if err != nil {
			log.Printf("brpop error: %v", err)
			time.Sleep(time.Second)
			continue
		}
		// res = [key, value]
		var j job
		if err := json.Unmarshal([]byte(res[1]), &j); err != nil {
			log.Printf("bad job payload: %v", err)
			continue
		}
		jobs <- j.SubmissionID
	}
}

// process judges one submission and persists the verdict + recomputed score.
func process(ctx context.Context, pool *pgxpool.Pool, subID string, lim runner.Limits) {
	// Mark running.
	_, _ = pool.Exec(ctx, `UPDATE submissions SET verdict='RUNNING' WHERE id=$1`, subID)

	var (
		userID, problemID, contestID, language, code string
		timeLimitMS, memLimitMB                       int
	)
	err := pool.QueryRow(ctx, `
		SELECT s.user_id, s.problem_id, s.contest_id, s.language, s.code,
		       p.time_limit_ms, p.memory_limit_mb
		FROM submissions s JOIN problems p ON p.id = s.problem_id
		WHERE s.id=$1`, subID).
		Scan(&userID, &problemID, &contestID, &language, &code, &timeLimitMS, &memLimitMB)
	if err != nil {
		log.Printf("load submission %s: %v", subID, err)
		_, _ = pool.Exec(ctx, `UPDATE submissions SET verdict='SYSTEM_ERROR' WHERE id=$1`, subID)
		return
	}

	// Per-problem limits override defaults.
	if memLimitMB > 0 {
		lim.MemoryMB = memLimitMB
	}
	if timeLimitMS > 0 {
		lim.WallSeconds = maxInt(2, (timeLimitMS/1000)+3)
	}

	// Load ALL test cases (hidden + sample). They never leave the backend/judge.
	rows, err := pool.Query(ctx,
		`SELECT input, expected_output FROM test_cases WHERE problem_id=$1 ORDER BY ordinal`, problemID)
	if err != nil {
		_, _ = pool.Exec(ctx, `UPDATE submissions SET verdict='SYSTEM_ERROR' WHERE id=$1`, subID)
		return
	}
	var tests []runner.TestCase
	for rows.Next() {
		var t runner.TestCase
		_ = rows.Scan(&t.Input, &t.ExpectedOutput)
		tests = append(tests, t)
	}
	rows.Close()

	result := runner.Judge(ctx, language, code, tests, lim)

	_, err = pool.Exec(ctx, `
		UPDATE submissions
		SET verdict=$2, passed_tests=$3, total_tests=$4, runtime_ms=$5,
		    compile_log=$6, judged_at=now()
		WHERE id=$1`,
		subID, string(result.Verdict), result.PassedTests, result.TotalTests,
		result.RuntimeMS, truncate(result.CompileLog, 4000))
	if err != nil {
		log.Printf("persist verdict %s: %v", subID, err)
		return
	}

	// Recompute this participant's score for the problem (server-authoritative).
	recomputeScore(ctx, pool, userID, contestID, problemID)
	log.Printf("judged %s => %s (%d/%d)", subID, result.Verdict, result.PassedTests, result.TotalTests)
}

// recomputeScore mirrors the backend scoring rule so verdicts immediately
// reflect on the leaderboard. Kept intentionally simple and identical in logic.
func recomputeScore(ctx context.Context, pool *pgxpool.Pool, userID, contestID, problemID string) {
	var maxScore int
	if err := pool.QueryRow(ctx, `SELECT max_score FROM problems WHERE id=$1`, problemID).Scan(&maxScore); err != nil {
		return
	}
	var solvedAt *time.Time
	accepted := false
	if err := pool.QueryRow(ctx, `
		SELECT MIN(created_at) FROM submissions
		WHERE user_id=$1 AND problem_id=$2 AND verdict='ACCEPTED'`,
		userID, problemID).Scan(&solvedAt); err == nil && solvedAt != nil {
		accepted = true
	}

	var bestPassed, bestTotal int
	_ = pool.QueryRow(ctx, `
		SELECT COALESCE(MAX(passed_tests),0), COALESCE(MAX(total_tests),0)
		FROM submissions WHERE user_id=$1 AND problem_id=$2`,
		userID, problemID).Scan(&bestPassed, &bestTotal)

	base := 0
	if accepted {
		base = maxScore
	} else if bestTotal > 0 {
		base = maxScore * bestPassed / bestTotal
	}

	var hintPenalty int
	_ = pool.QueryRow(ctx,
		`SELECT COALESCE(SUM(score_penalty),0) FROM hint_purchases WHERE user_id=$1 AND problem_id=$2`,
		userID, problemID).Scan(&hintPenalty)

	final := base - hintPenalty
	if final < 0 {
		final = 0
	}
	_, _ = pool.Exec(ctx, `
		INSERT INTO scores (user_id, problem_id, contest_id, raw_score, penalties, final_score, solved_at, updated_at)
		VALUES ($1,$2,$3,$4,$5,$6,$7, now())
		ON CONFLICT (user_id, problem_id) DO UPDATE
		SET raw_score=$4, penalties=$5, final_score=$6, solved_at=$7, updated_at=now()`,
		userID, problemID, contestID, base, hintPenalty, final, solvedAt)

	// On solve, flip unlock state to SOLVED.
	if accepted {
		_, _ = pool.Exec(ctx,
			`UPDATE unlocks SET state='SOLVED' WHERE user_id=$1 AND problem_id=$2`, userID, problemID)
	}
}

func postgresDSN() string {
	return "postgres://" + env("POSTGRES_USER", "codequest") + ":" +
		env("POSTGRES_PASSWORD", "codequest_dev_pw") + "@" +
		env("POSTGRES_HOST", "postgres") + ":" + env("POSTGRES_PORT", "5432") + "/" +
		env("POSTGRES_DB", "codequest") + "?sslmode=disable"
}

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}
func envInt(k string, def int) int {
	if v := os.Getenv(k); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}
func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}
func truncate(s string, n int) string {
	if len(s) > n {
		return s[:n]
	}
	return s
}
