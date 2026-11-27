/**
 * ESLint Configuration for TypeScript Type Safety
 * 
 * Enforces strict type safety in the backend to prevent regressions
 * after refactoring from Record<string, unknown> patterns
 */

module.exports = {
  extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended-type-checked'],
  parser: '@typescript-eslint/parser',
  plugins: ['@typescript-eslint'],
  
  // Override base config
  rules: {
    /**
     * CRITICAL: Prevent use of 'any' type
     */
    '@typescript-eslint/no-explicit-any': 'error',

    /**
     * CRITICAL: Prevent unsafe type operations
     */
    '@typescript-eslint/no-unsafe-assignment': 'error',
    '@typescript-eslint/no-unsafe-member-access': 'error',
    '@typescript-eslint/no-unsafe-argument': 'error',
    '@typescript-eslint/no-unsafe-call': 'error',
    '@typescript-eslint/no-unsafe-return': 'error',

    /**
     * REQUIRED: Enforce explicit function return types
     */
    '@typescript-eslint/explicit-function-return-types': [
      'error',
      {
        allowExpressions: true,
        allowTypedFunctionExpressions: true,
        allowHigherOrderFunctions: true,
      },
    ],

    /**
     * REQUIRED: Use proper type narrowing
     */
    '@typescript-eslint/no-unnecessary-type-assertion': 'error',
    '@typescript-eslint/consistent-type-assertions': [
      'error',
      {
        assertionStyle: 'as',
        objectLiteralTypeAssertions: 'never',
      },
    ],

    /**
     * REQUIRED: Proper error type handling
     */

    /**
     * REQUIRED: Enforce strict null handling
     */
    '@typescript-eslint/strict-boolean-expressions': [
      'error',
      {
        allowString: false,
        allowNumber: false,
        allowNullableObject: false,
      },
    ],

    /**
     * REQUIRED: Prevent any-like patterns
     */
    '@typescript-eslint/no-redundant-type-constituents': 'error',

    /**
     * RECOMMENDED: Enforce const assertions for immutable objects
     */
    '@typescript-eslint/prefer-as-const': 'error',

    /**
     * RECOMMENDED: Enforce Promise consistency
     */
    '@typescript-eslint/no-floating-promises': 'error',
    'no-promise-executor-return': 'error',

    /**
     * RECOMMENDED: Proper async/await patterns
     */
    '@typescript-eslint/require-await': 'warn',
    '@typescript-eslint/return-await': 'error',

    /**
     * RECOMMENDED: Type definition best practices
     */
    '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
    '@typescript-eslint/consistent-type-imports': [
      'error',
      {
        prefer: 'type-imports',
        disallowTypeAnnotations: true,
      },
    ],

    /**
     * RECOMMENDED: Function parameter validation
     */
    '@typescript-eslint/explicit-member-accessibility': [
      'error',
      {
        accessibility: 'explicit',
        overrides: {
          constructors: 'no-public',
        },
      },
    ],

    /**
     * STANDARD: Enforce consistent naming
     */
    '@typescript-eslint/naming-convention': [
      'error',
      {
        selector: 'variable',
        format: ['camelCase', 'UPPER_CASE', 'PascalCase'],
      },
      {
        selector: 'function',
        format: ['camelCase'],
      },
      {
        selector: 'typeLike',
        format: ['PascalCase'],
      },
    ],

    /**
     * STANDARD: Prevent unused variables
     */
    '@typescript-eslint/no-unused-vars': [
      'error',
      {
        argsIgnorePattern: '^_',
        caughtErrors: 'all',
        caughtErrorsIgnorePattern: '^_',
      },
    ],
  },

  /**
   * Override for test files (slightly more lenient)
   */
  overrides: [
    {
      files: ['**/*.test.ts', '**/*.spec.ts'],
      rules: {
        '@typescript-eslint/explicit-function-return-types': 'off',
        '@typescript-eslint/no-explicit-any': 'warn',
      },
    },
    {
      files: ['**/*.d.ts'],
      rules: {
        '@typescript-eslint/no-explicit-any': 'off',
        '@typescript-eslint/explicit-function-return-types': 'off',
      },
    },
  ],

  /**
   * ParserOptions for type-checking
   */
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    project: './tsconfig.json',
    tsconfigRootDir: __dirname,
  },

  /**
   * Environment configuration
   */
  env: {
    node: true,
    es2022: true,
  },
};
