package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"time"

	"codequest/backend/internal/api"
	"codequest/backend/internal/auth"
	"codequest/backend/internal/config"
	"codequest/backend/internal/contest"
	"codequest/backend/internal/db"
	"codequest/backend/internal/game"
	"codequest/backend/internal/leaderboard"
	"codequest/backend/internal/queue"
)

func main() {
	cmd := "serve"
	if len(os.Args) > 1 {
		cmd = os.Args[1]
	}

	cfg := config.Load()
	ctx := context.Background()

	pool, err := db.Connect(ctx, cfg.PostgresDSN)
	if err != nil {
		log.Fatalf("db connect: %v", err)
	}
	defer pool.Close()

	q := queue.New(cfg.RedisAddr)

	switch cmd {
	case "seed":
		if err := runSeed(ctx, pool); err != nil {
			log.Fatalf("seed: %v", err)
		}
		log.Println("seed complete")
		return
	case "serve":
		srv := &api.Server{
			Cfg:         cfg,
			DB:          pool,
			Auth:        auth.New(cfg.JWTSecret),
			Contest:     contest.New(pool),
			Game:        game.New(pool),
			Leaderboard: leaderboard.New(pool),
			Queue:       q,
		}
		httpSrv := &http.Server{
			Addr:              ":" + cfg.APIPort,
			Handler:           srv.Router(),
			ReadHeaderTimeout: 10 * time.Second,
		}
		log.Printf("CODE QUEST API listening on :%s", cfg.APIPort)
		if err := httpSrv.ListenAndServe(); err != nil {
			log.Fatalf("serve: %v", err)
		}
	default:
		log.Fatalf("unknown command %q (use: serve | seed)", cmd)
	}
}
