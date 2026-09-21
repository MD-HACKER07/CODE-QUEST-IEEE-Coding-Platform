package config

import (
	"fmt"
	"os"
	"strconv"
)

// Config holds all runtime configuration, loaded from environment.
type Config struct {
	APIPort    string
	JWTSecret  string
	CORSOrigin string

	PostgresDSN string
	RedisAddr   string

	JudgeConcurrency int
}

func Load() Config {
	return Config{
		APIPort:    getEnv("API_PORT", "8080"),
		JWTSecret:  getEnv("JWT_SECRET", "dev_secret_change_me_dev_secret_change"),
		CORSOrigin: getEnv("CORS_ORIGIN", "http://localhost:3000"),
		PostgresDSN: fmt.Sprintf(
			"postgres://%s:%s@%s:%s/%s?sslmode=disable",
			getEnv("POSTGRES_USER", "codequest"),
			getEnv("POSTGRES_PASSWORD", "codequest_dev_pw"),
			getEnv("POSTGRES_HOST", "postgres"),
			getEnv("POSTGRES_PORT", "5432"),
			getEnv("POSTGRES_DB", "codequest"),
		),
		RedisAddr:        getEnv("REDIS_ADDR", "redis:6379"),
		JudgeConcurrency: getEnvInt("JUDGE_CONCURRENCY", 16),
	}
}

func getEnv(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func getEnvInt(key string, def int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}
