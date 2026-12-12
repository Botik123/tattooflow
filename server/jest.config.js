module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/*.test.ts'],
  transform: {
    '^.+\.ts$': [
      'ts-jest',
      {
        // Проект собирается под NodeNext — isolatedModules убирает предупреждение ts-jest
        tsconfig: { isolatedModules: true },
      },
    ],
  },
};