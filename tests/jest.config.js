const path = require('path');

const extension = path.resolve(__dirname, '../extensions/segmentation-workflow');
const modules = path.join(__dirname, 'node_modules');

// The adapter writing the DICOM SEG differs between OHIF versions, the exported objects must not.
const project = version => ({
  displayName: `OHIF ${version}`,
  rootDir: extension,
  testMatch: ['<rootDir>/src/**/*.test.ts'],
  testEnvironment: 'node',
  modulePaths: [modules],
  moduleNameMapper: {
    '^@cornerstonejs/adapters$': path.join(modules, `adapters-ohif-${version}/dist/esm/index.js`),
    // Not installed: the tests provide what is used of them.
    '^@cornerstonejs/core$': path.join(__dirname, 'stubs/cornerstone-core.js'),
    '^@cornerstonejs/tools$': path.join(__dirname, 'stubs/cornerstone-tools.js'),
    '^@ohif/core/src$': path.join(__dirname, 'stubs/ohif-core.js'),
  },
  transform: {
    '\\.[jt]sx?$': [
      require.resolve('babel-jest'),
      {
        configFile: false,
        babelrc: false,
        presets: [
          [require.resolve('@babel/preset-env'), { targets: { node: 'current' } }],
          require.resolve('@babel/preset-react'),
          require.resolve('@babel/preset-typescript'),
        ],
      },
    ],
  },
  // These packages are published as ES modules.
  transformIgnorePatterns: ['node_modules/(?!(@cornerstonejs|adapters-ohif-[\\d.]+|zustand)/)'],
});

module.exports = { projects: ['3.11', '3.13'].map(project) };
