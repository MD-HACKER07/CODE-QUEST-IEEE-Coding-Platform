package main

import (
	"context"
	"time"

	"codequest/backend/internal/auth"

	"github.com/jackc/pgx/v5/pgxpool"
)

// runSeed creates an admin user and a demo LIVE contest with one mission +
// hidden tests + hints, so the platform is testable end-to-end immediately.
func runSeed(ctx context.Context, pool *pgxpool.Pool) error {
	adminHash, _ := auth.HashPassword("qazwsxedcrfvtgbyhnujmikolp")
	partHash, _ := auth.HashPassword("student123")

	var adminID, playerID string
	// Admin logs in with admin@sanjivani.com. Re-seeding rotates the password.
	if err := pool.QueryRow(ctx, `
		INSERT INTO users (username,email,password_hash,display_name,role)
		VALUES ('admin@sanjivani.com','admin@sanjivani.com',$1,'Contest Admin','contest_admin')
		ON CONFLICT (username) DO UPDATE
		SET email=EXCLUDED.email, password_hash=EXCLUDED.password_hash, role='contest_admin'
		RETURNING id`, adminHash).Scan(&adminID); err != nil {
		return err
	}
	if err := pool.QueryRow(ctx, `
		INSERT INTO users (username,email,password_hash,display_name,role,
		    first_name,last_name,prn,department,year_of_study,section,mobile)
		VALUES ('2124UCSM2999','player@sanjivani.edu.in',$1,'Demo Player','participant',
		    'Demo','Player','2124UCSM2999','B.Tech - CSE','Third Year','A','9999999999')
		ON CONFLICT (username) DO UPDATE SET email=EXCLUDED.email, password_hash=EXCLUDED.password_hash
		RETURNING id`, partHash).Scan(&playerID); err != nil {
		return err
	}

	// Demo roster: one already-registered PRN (the demo player) and one OPEN
	// PRN the organizer can use to test the full registration flow.
	_, _ = pool.Exec(ctx, `
		INSERT INTO roster (prn,email,first_name,last_name,department,year_of_study,section,mobile,registered_user_id)
		VALUES ('2124UCSM2999','player@sanjivani.edu.in','Demo','Player','B.Tech - CSE','Third Year','A','9999999999',$1)
		ON CONFLICT (prn) DO NOTHING`, playerID)
	_, _ = pool.Exec(ctx, `
		INSERT INTO roster (prn,email,first_name,last_name,department,year_of_study,section,mobile)
		VALUES ('2124UCSM2001','asha.patil@sanjivani.edu.in','Asha','Patil','B.Tech - CSE','Third Year','A','9876543210')
		ON CONFLICT (prn) DO NOTHING`)

	start := time.Now().Add(-1 * time.Minute)
	end := time.Now().Add(3 * time.Hour)
	var contestID string
	if err := pool.QueryRow(ctx, `
		INSERT INTO contests (title, start_time, end_time, state, rules, config)
		VALUES ('CODE QUEST Demo', $1, $2, 'LIVE',
		        'Solve missions, spend coins on hints, climb the leaderboard.',
		        '{"starting_coins":100,"penalty_per_wrong":0,"languages":["python","cpp","java"]}')
		RETURNING id`, start, end).Scan(&contestID); err != nil {
		return err
	}

	// Enroll the demo player.
	_, _ = pool.Exec(ctx, `
		INSERT INTO contest_participants (contest_id, user_id, coins)
		VALUES ($1,$2,100) ON CONFLICT DO NOTHING`, contestID, playerID)

	// Mission 1 — Sum of Two Numbers.
	var probID string
	if err := pool.QueryRow(ctx, `
		INSERT INTO problems (contest_id, title, statement, difficulty, max_score,
		    time_limit_ms, memory_limit_mb, mission_order, unlock_rule)
		VALUES ($1,'Mission 1 - Sum Arena',
		        'Read two integers a and b on one line separated by a space. Print their sum.',
		        'easy',50,2000,256,1,'{"type":"available"}')
		RETURNING id`, contestID).Scan(&probID); err != nil {
		return err
	}

	// Hidden + sample tests.
	tests := []struct {
		in, out string
		hidden  bool
	}{
		{"2 3\n", "5", false},
		{"10 20\n", "30", true},
		{"-5 5\n", "0", true},
		{"1000000 2000000\n", "3000000", true},
	}
	for i, t := range tests {
		_, _ = pool.Exec(ctx, `
			INSERT INTO test_cases (problem_id, input, expected_output, hidden, weight, ordinal)
			VALUES ($1,$2,$3,$4,1,$5)`, probID, t.in, t.out, t.hidden, i)
	}

	// Hints.
	_, _ = pool.Exec(ctx, `
		INSERT INTO hints (problem_id, level, text, coin_cost, score_penalty) VALUES
		($1,1,'Read the whole line and split on whitespace.',10,2),
		($1,2,'Convert both tokens to integers before adding.',20,5)
		ON CONFLICT DO NOTHING`, probID)

	// A couple of power-ups.
	_, _ = pool.Exec(ctx, `
		INSERT INTO powerups (name, effect, config, coin_cost) VALUES
		('Time Boost','time_boost','{"extra_ms":300000}',0),
		('Retry Shield','retry_shield','{}',0)
		ON CONFLICT DO NOTHING`)

	// Grant the demo player one Time Boost.
	_, _ = pool.Exec(ctx, `
		INSERT INTO user_powerups (user_id, powerup_id, contest_id, quantity)
		SELECT $1, p.id, $2, 1 FROM powerups p WHERE p.effect='time_boost'
		ON CONFLICT DO NOTHING`, playerID, contestID)

	return nil
}
