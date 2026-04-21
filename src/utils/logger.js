const level = process.env.LOG_LEVEL || 'info';

function ts() {
  return new Date().toISOString();
}

export const logger = {
  info: (...args) => {
    if (['info', 'debug'].includes(level)) console.log(ts(), '[INFO]', ...args);
  },
  warn: (...args) => console.warn(ts(), '[WARN]', ...args),
  error: (...args) => console.error(ts(), '[ERROR]', ...args),
  debug: (...args) => {
    if (level === 'debug') console.debug(ts(), '[DEBUG]', ...args);
  },
};
