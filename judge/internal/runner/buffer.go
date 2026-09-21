package runner

// limitedBuffer caps captured output to guard against output-size abuse.
type limitedBuffer struct {
	buf      []byte
	max      int
	overflow bool
}

func (b *limitedBuffer) Write(p []byte) (int, error) {
	if b.max > 0 && len(b.buf) >= b.max {
		b.overflow = true
		return len(p), nil // discard extra but keep the writer happy
	}
	if b.max > 0 && len(b.buf)+len(p) > b.max {
		p = p[:b.max-len(b.buf)]
		b.overflow = true
	}
	b.buf = append(b.buf, p...)
	return len(p), nil
}

func (b *limitedBuffer) String() string { return string(b.buf) }
