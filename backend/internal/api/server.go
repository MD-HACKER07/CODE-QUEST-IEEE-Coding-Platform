package api

import (
	"net/http"
	"strings"
	"time"

	"codequest/backend/internal/auth"
	"codequest/backend/internal/config"
	"codequest/backend/internal/contest"
	"codequest/backend/internal/game"
	"codequest/backend/internal/httpx"
	"codequest/backend/internal/leaderboard"
	"codequest/backend/internal/queue"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Server bundles dependencies for all HTTP handlers.
type Server struct {
	Cfg         config.Config
	DB          *pgxpool.Pool
	Auth        *auth.Service
	Contest     *contest.Service
	Game        *game.Service
	Leaderboard *leaderboard.Service
	Queue       *queue.Client
	Live        *liveMonitor
}

func (s *Server) Router() http.Handler {
	if s.Live == nil {
		s.Live = newLiveMonitor()
	}
	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(30 * time.Second))
	// CORS_ORIGIN may be a comma-separated list so the app works via the domain,
	// the nginx port-80 origin, and the direct :8090 origin simultaneously.
	origins := []string{}
	for _, o := range strings.Split(s.Cfg.CORSOrigin, ",") {
		if t := strings.TrimSpace(o); t != "" {
			origins = append(origins, t)
		}
	}
	if len(origins) == 0 {
		origins = []string{"*"}
	}
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   origins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Authorization", "Content-Type"},
		AllowCredentials: true,
	}))

	authLimit := httpx.NewLimiter(5, 10)   // login/register: 5 rps, burst 10
	apiLimit := httpx.NewLimiter(50, 100)  // general API
	submitLimit := httpx.NewLimiter(2, 5)  // submissions: throttle spam

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		httpx.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	// Public: resolve the current active contest (LIVE preferred, else latest).
	r.Get("/contests/active", s.handleActiveContest)

	// --- Public auth ---
	r.Group(func(r chi.Router) {
		r.Use(authLimit.Middleware(httpx.ClientIP))
		r.Post("/auth/register", s.handleRegister)
		r.Post("/auth/login", s.handleLogin)
	})

	// --- Authenticated participant API ---
	r.Group(func(r chi.Router) {
		r.Use(s.Auth.Middleware)
		r.Use(apiLimit.Middleware(s.userKey))

		r.Get("/contests/{id}", s.handleGetContest)
		r.Get("/contests/{id}/state", s.handleContestClock)
		r.Get("/contests/{id}/missions", s.handleMissions)
		r.Get("/contests/{id}/leaderboard", s.handleLeaderboard)
		r.Get("/contests/{id}/announcements", s.handleAnnouncements)
		r.Get("/contests/{id}/stream", s.handleStream) // SSE

		r.Get("/problems/{id}", s.handleGetProblem)
		r.Get("/problems/{id}/hints", s.handleListHints)
		r.Post("/problems/{id}/hints/{hintId}/purchase", s.handlePurchaseHint)

		r.With(submitLimit.Middleware(s.userKey)).
			Post("/problems/{id}/submissions", s.handleSubmit)
		r.Get("/submissions/{id}", s.handleGetSubmission)

		r.Get("/me/wallet", s.handleWallet)
		r.Get("/me/powerups", s.handlePowerups)
		r.Post("/powerups/{id}/use", s.handleUsePowerup)

		// Anti-cheat: client reports integrity events; stored for review.
		r.Post("/contests/{id}/integrity", s.handleIntegrityEvent)

		// Live camera monitoring: participant pushes latest snapshot (in-memory only).
		r.Post("/me/monitor/frame", s.handlePushFrame)
	})

	// --- Admin / problem-setter API ---
	r.Group(func(r chi.Router) {
		r.Use(s.Auth.Middleware)
		r.Use(auth.RequireRole("contest_admin", "tech_admin", "problem_setter"))
		s.mountAdmin(r)
	})

	return r
}

func (s *Server) userKey(r *http.Request) string {
	if c := auth.FromContext(r.Context()); c != nil {
		return c.UserID
	}
	return httpx.ClientIP(r)
}
