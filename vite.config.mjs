import tailwind from "@tailwindcss/vite";
export default {
  base: "./",
  plugins: [tailwind()],
  build: { chunkSizeWarningLimit: 1500 },
};
