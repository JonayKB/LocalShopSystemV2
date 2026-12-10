type News = {
  id?: number;
  title: string;
  body: string;
  image?: string | null;
  /** false = oculta: solo se ve en el panel. */
  published: boolean;
  createdAt?: string;
  updatedAt?: string;
};
export default News;
