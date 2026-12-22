/** Vite publishes the file and gives its address. */
declare module "*.woff2?url" {
  const url: string;
  export default url;
}
/** The text of the file, as it is. */
declare module "*.css?raw" {
  const text: string;
  export default text;
}
