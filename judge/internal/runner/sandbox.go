package runner

import (
	"bytes"
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"time"
)

// Limits are the resource caps applied to every sandboxed execution.
type Limits struct {
	CPUSeconds  float64 // cpu quota (approx via --cpus)
	WallSeconds int     // hard wall-clock kill
	MemoryMB    int
	OutputKB    int
	PidsLimit   int
}

func DefaultLimits() Limits {
	return Limits{
		CPUSeconds:  envFloat("JUDGE_DEFAULT_CPU_SECONDS", 2),
		WallSeconds: envInt("JUDGE_DEFAULT_WALL_SECONDS", 6),
		MemoryMB:    envInt("JUDGE_DEFAULT_MEMORY_MB", 256),
		OutputKB:    envInt("JUDGE_DEFAULT_OUTPUT_KB", 1024),
		PidsLimit:   64,
	}
}

// ExecResult captures one container run.
type ExecResult struct {
	Stdout     string
	Stderr     string
	ExitCode   int
	TimedOut   bool
	OOM        bool // memory limit hit
	DurationMS int
}

// runContainer executes argv inside a fresh, hardened, disposable container
// bound to workDir. Security posture:
//   --network none        : no outbound network for untrusted code
//   --read-only + tmpfs   : immutable rootfs, only /work is writable
//   --cap-drop ALL        : drop all Linux capabilities
//   --security-opt no-new-privileges
//   --pids-limit          : block fork bombs
//   --memory / --cpus     : cgroup resource caps
//   --rm                  : container is destroyed after the run
func runContainer(ctx context.Context, image, workDir string, lim Limits, stdin string, argv []string) ExecResult {
	wall := time.Duration(lim.WallSeconds) * time.Second
	runCtx, cancel := context.WithTimeout(ctx, wall+2*time.Second)
	defer cancel()

	args := []string{
		"run", "--rm", "-i",
		"--network", "none",
		"--read-only",
		"--tmpfs", "/tmp:rw,size=64m",
		"--cap-drop", "ALL",
		"--security-opt", "no-new-privileges",
		"--pids-limit", strconv.Itoa(lim.PidsLimit),
		"--memory", strconv.Itoa(lim.MemoryMB) + "m",
		"--memory-swap", strconv.Itoa(lim.MemoryMB) + "m", // disable swap
		"--cpus", strconv.FormatFloat(lim.CPUSeconds, 'f', 2, 64),
		"-v", workDir + ":/work:rw",
		"-w", "/work",
		"--user", "1000:1000",
		image,
	}
	args = append(args, argv...)

	cmd := exec.CommandContext(runCtx, "docker", args...)
	cmd.Stdin = bytes.NewBufferString(stdin)

	var outBuf, errBuf limitedBuffer
	outBuf.max = lim.OutputKB * 1024
	errBuf.max = 64 * 1024
	cmd.Stdout = &outBuf
	cmd.Stderr = &errBuf

	start := time.Now()
	err := cmd.Run()
	dur := int(time.Since(start).Milliseconds())

	res := ExecResult{
		Stdout:     outBuf.String(),
		Stderr:     errBuf.String(),
		DurationMS: dur,
	}

	if runCtx.Err() == context.DeadlineExceeded {
		res.TimedOut = true
		res.ExitCode = -1
		return res
	}
	if err != nil {
		if ee, ok := err.(*exec.ExitError); ok {
			res.ExitCode = ee.ExitCode()
			// Docker returns 137 for OOM/SIGKILL.
			if res.ExitCode == 137 {
				res.OOM = true
			}
		} else {
			res.ExitCode = -1
		}
	}
	return res
}

// workRoot is the shared directory bind-mounted from the host into the judge
// container at the SAME path. Submission temp dirs must live here so that the
// sibling sandbox containers (spawned via the host Docker daemon) can bind-mount
// them — a path created only inside the judge container is invisible to the host.
func workRoot() string {
	if v := os.Getenv("JUDGE_WORK_DIR"); v != "" {
		return v
	}
	return "/tmp/cq-judge"
}

// writeSource creates a temp working dir with the submission source file.
func writeSource(lang Language, code string) (string, error) {
	root := workRoot()
	if err := os.MkdirAll(root, 0777); err != nil {
		return "", err
	}
	dir, err := os.MkdirTemp(root, "cq-sub-*")
	if err != nil {
		return "", err
	}
	if err := os.WriteFile(filepath.Join(dir, lang.SourceFile), []byte(code), 0644); err != nil {
		os.RemoveAll(dir)
		return "", err
	}
	// Make the dir writable by the container's unprivileged user.
	_ = os.Chmod(dir, 0777)
	return dir, nil
}

func envInt(k string, def int) int {
	if v := os.Getenv(k); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}

func envFloat(k string, def float64) float64 {
	if v := os.Getenv(k); v != "" {
		if n, err := strconv.ParseFloat(v, 64); err == nil {
			return n
		}
	}
	return def
}
