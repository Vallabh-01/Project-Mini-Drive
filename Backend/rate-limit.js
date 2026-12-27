// One Render instance. Fixed windows expire even if a client keeps retrying.
export function rateLimit(max, windowMs, key = (req) => req.ip) {
  const counters = new Map();
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [id, counter] of counters)
      if (counter.end <= now) counters.delete(id);
  }, windowMs);
  sweep.unref();
  return (req, res, next) => {
    const id = key(req);
    const now = Date.now();
    let counter = counters.get(id);
    if (!counter || counter.end <= now) {
      counter = { end: now + windowMs, count: 0 };
      counters.set(id, counter);
    }
    if (++counter.count <= max) return next();
    const seconds = Math.ceil((counter.end - now) / 1000);
    res
      .set("Retry-After", String(seconds))
      .status(429)
      .json({
        message: `Too many requests. Try again in ${seconds} seconds.`,
      });
  };
}
