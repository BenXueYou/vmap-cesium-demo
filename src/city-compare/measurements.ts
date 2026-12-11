export interface FrameSample {
  interval: number
  visible: boolean
  calls: number
}

export function summarizeFrames(samples: readonly FrameSample[]) {
  const intervals = samples.map(sample =>
    sample.interval).sort((a, b) =>
    a - b)
  const calls = samples.map(sample =>
    sample.calls).sort((a, b) =>
    a - b)

  function percentile(values: number[], fraction: number) {
    const value = values[Math.ceil(values.length * fraction) - 1]
    return value === undefined ? null : Math.round(value * 100) / 100
  }
  return {
    frames: samples.length,
    p95Ms: percentile(intervals, 0.95),
    p99Ms: percentile(intervals, 0.99),
    over100Ms: intervals.filter(interval =>
      interval > 100).length,
    emptyFrames: samples.filter(sample =>
      !sample.visible).length,
    medianDrawCalls: percentile(calls, 0.5),
  }
}
