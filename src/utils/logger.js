const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const activeLevel = LEVELS[process.env.LOG_LEVEL || 'info'] ?? LEVELS.info;

function write(level, message, context = {}) {
  if ((LEVELS[level] ?? LEVELS.info) > activeLevel) {
    return;
  }
  const entry = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    message,
    ...context,
  });
  if (level === 'error') {
    console.error(entry);
  } else {
    console.log(entry);
  }
}

/**
 * Structured JSON logger for application events.
 */
export const logger = {
  error: (message, context) => write('error', message, context),
  warn: (message, context) => write('warn', message, context),
  info: (message, context) => write('info', message, context),
  debug: (message, context) => write('debug', message, context),
};
