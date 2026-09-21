import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        quest: {
          bg: "#0b1020",
          panel: "#141a2e",
          accent: "#6d5efc",
          gold: "#f5c451",
          good: "#31c48d",
          bad: "#f05252",
        },
      },
    },
  },
  plugins: [],
};
export default config;
