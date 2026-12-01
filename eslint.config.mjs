import nx from "@nx/eslint-plugin";

const eslintConfig = [
    ...nx.configs["flat/base"],
    ...nx.configs["flat/typescript"],
    ...nx.configs["flat/javascript"],
    {
      "ignores": [
        "**/dist",
        "**/out-tsc",
        "**/vitest.config.*.timestamp*"
      ]
    },
    {
        files: [
            "**/*.ts",
            "**/*.tsx",
            "**/*.js",
            "**/*.jsx"
        ],
        rules: {
            "@nx/enforce-module-boundaries": [
                "error",
                {
                    enforceBuildableLibDependency: true,
                    allow: [
                        "^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$"
                    ],
                    depConstraints: [
                        {
                            sourceTag: "scope:web",
                            onlyDependOnLibsWithTags: [
                                "scope:shared",
                                "scope:web"
                            ]
                        },
                        {
                            sourceTag: "scope:api",
                            onlyDependOnLibsWithTags: [
                                "scope:shared",
                                "scope:api"
                            ]
                        },
                        {
                            sourceTag: "scope:shared",
                            onlyDependOnLibsWithTags: [
                                "scope:shared"
                            ]
                        },
                        {
                            sourceTag: "scope:e2e",
                            onlyDependOnLibsWithTags: [
                                "scope:shared",
                                "scope:web",
                                "scope:api"
                            ]
                        },
                        {
                            sourceTag: "type:domain",
                            onlyDependOnLibsWithTags: [
                                "type:domain"
                            ]
                        },
                        {
                            sourceTag: "type:contracts",
                            onlyDependOnLibsWithTags: [
                                "type:contracts"
                            ]
                        }
                    ]
                }
            ]
        }
    },
    {
        files: [
            "**/*.ts",
            "**/*.tsx",
            "**/*.cts",
            "**/*.mts",
            "**/*.js",
            "**/*.jsx",
            "**/*.cjs",
            "**/*.mjs"
        ],
        // Override or add rules here
        rules: {}
    }
];

export default eslintConfig;
