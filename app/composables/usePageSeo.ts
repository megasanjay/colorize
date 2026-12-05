/** Per-page title/description for search engines and link previews. */
export const usePageSeo = (options: {
  title?: string;
  description: string;
}) => {
  const title = options.title ? `${options.title} · Colorize` : "Colorize";
  useSeoMeta({
    title,
    ogTitle: title,
    twitterTitle: title,
    description: options.description,
    ogDescription: options.description,
    twitterDescription: options.description,
  });
};
