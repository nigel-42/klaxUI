package version

import "testing"

func TestCurrentReturnsStampedValues(t *testing.T) {
	got := Current()
	if got.Version == "" || got.Commit == "" || got.BuildTime == "" {
		t.Fatalf("empty version info: %+v", got)
	}
}
