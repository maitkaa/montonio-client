module.exports = {
    preset: "ts-jest",
    testEnvironment: "node",
    setupFiles: ["<rootDir>/test/utils/jest.setup.js"],
    setupFilesAfterEnv: ["<rootDir>/test/utils/jest.afterEnv.js"],
};
