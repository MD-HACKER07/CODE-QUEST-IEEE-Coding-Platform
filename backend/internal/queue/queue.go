package queue

import (
	"context"
	"encoding/json"

	"github.com/redis/go-redis/v9"
)

const SubmissionQueueKey = "cq:submissions"

// Job is the submission work item placed on the Redis queue and consumed by the
// judge workers. Kept minimal; the judge loads code/tests by submission id.
type Job struct {
	SubmissionID string `json:"submission_id"`
}

type Client struct{ rdb *redis.Client }

func New(addr string) *Client {
	return &Client{rdb: redis.NewClient(&redis.Options{Addr: addr})}
}

func (c *Client) Redis() *redis.Client { return c.rdb }

// Enqueue pushes a submission job (LPUSH; workers BRPOP for FIFO).
func (c *Client) Enqueue(ctx context.Context, j Job) error {
	b, _ := json.Marshal(j)
	return c.rdb.LPush(ctx, SubmissionQueueKey, b).Err()
}

// Depth reports pending jobs for the live monitor.
func (c *Client) Depth(ctx context.Context) (int64, error) {
	return c.rdb.LLen(ctx, SubmissionQueueKey).Result()
}

func (c *Client) Ping(ctx context.Context) error {
	return c.rdb.Ping(ctx).Err()
}
