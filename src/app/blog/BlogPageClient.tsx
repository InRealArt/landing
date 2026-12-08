'use client'

import Hero from '@/components/blog/Hero';
import BlogCategories from '@/components/blog/BlogCategories';
import FeaturedPost from '@/components/blog/FeaturedPost';
import OthersPosts from '@/components/blog/OthersPosts';
import BlogAnimations from '@/components/blog/BlogAnimations';
import type { SeoPost } from '@/types/seoPost'
import type { BlogCategory } from '@/components/blog/BlogCategories'
import type { PostsPage } from '@/components/blog/OthersPosts'

type ByLang<T> = Record<'fr' | 'en', T>

// Données des deux langues d'interface, chargées par la page serveur
interface Props {
  featuredPostByLang: ByLang<SeoPost | null>
  categoriesByLang: ByLang<BlogCategory[]>
  initialPostsByLang: ByLang<PostsPage>
  initialPage: number
}

export default function BlogPageClient({
  featuredPostByLang,
  categoriesByLang,
  initialPostsByLang,
  initialPage,
}: Props) {
  return (
    <main className="min-h-screen bg-[var(--canvas-bg)] text-[var(--ink-black)] pt-headerSize">
      <BlogAnimations />
      <Hero />
      <BlogCategories categoriesByLang={categoriesByLang} />
      <FeaturedPost postByLang={featuredPostByLang} />
      <OthersPosts initialPostsByLang={initialPostsByLang} initialPage={initialPage} />
    </main>
  );
}
