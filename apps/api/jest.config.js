const path = require('path');
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: __dirname,
  roots: ['<rootDir>/src', '<rootDir>/test'],
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': [
      'ts-jest',
      { tsconfig: path.join(__dirname, 'tsconfig.json'), diagnostics: { exclude: ['**/modules/**', '**/common/prisma/**'] } },
    ],
  },
  testEnvironment: 'node',
  transformIgnorePatterns: ['/node_modules/', '/packages/shared/dist/'],
};
