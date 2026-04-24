import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        rosegold: {
          50: "#fff7f7",
          100: "#ffebec",
          200: "#ffd6da",
          300: "#ffb3bc",
          400: "#ff7d8c",
          500: "#f25c72",
        },
      },
    },
  },
  plugins: [],
};

export default config;
