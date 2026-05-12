const getServerPrefix = () => `[${process.env.SERVER_ID || 'server-1'}]`;

export const logger = {
  log: (...args) => console.log(getServerPrefix(), ...args),
  error: (...args) => console.error(getServerPrefix(), ...args),
  warn: (...args) => console.warn(getServerPrefix(), ...args),
  info: (...args) => console.info(getServerPrefix(), ...args),
};

export default logger;
