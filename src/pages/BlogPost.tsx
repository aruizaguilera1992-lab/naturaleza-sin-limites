import { absoluteUrl, DEFAULT_OG_IMAGE } from '@/lib/site';
import { useState } from 'react';
import { useParams, Navigate } from 'react-router-dom';
import { BlogPresentation } from '@/components/blog/BlogPresentation';
import { Helmet } from 'react-helmet-async';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { WhatsAppButton } from '@/components/WhatsAppButton';
import { ScrollToTop } from '@/components/ScrollToTop';
import { BlogBreadcrumbs } from '@/components/blog/BlogBreadcrumbs';
import { BlogArticleHero } from '@/components/blog/BlogArticleHero';
import { BlogArticleContent } from '@/components/blog/BlogArticleContent';
import { BlogShareBar } from '@/components/blog/BlogShareBar';
import { BlogAuthorBox } from '@/components/blog/BlogAuthorBox';
import { BlogRelatedPosts } from '@/components/blog/BlogRelatedPosts';
import { BlogCTA } from '@/components/blog/BlogCTA';
import { useBlogPosts } from '@/hooks/useBlogPosts';
import { Button } from '@/components/ui/button';
import { getRelatedYoutubeVideo } from '@/data/youtubeVideos';
import { YoutubeLitePlayer } from '@/components/YoutubeLitePlayer';

export default function BlogPost() {
  const { slug } = useParams<{ slug: string }>();
  const { posts, isPending, isError, refetch } = useBlogPosts();
  const post = posts.find(post => post.slug === slug);
  const [textMode, setTextMode] = useState(false);

  if (!post) {
    if (isPending) return <main className="min-h-screen bg-background p-8 text-foreground">Cargando artículo…</main>;
    if (isError) return <main className="min-h-screen bg-background p-8 text-foreground"><p role="alert">No se pudo cargar el artículo.</p><Button onClick={() => refetch()}>Reintentar</Button></main>;
    return <Navigate to="/blog" replace />;
  }
  const relatedVideo = getRelatedYoutubeVideo(post.slug);

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt,
    image: post.featuredImage,
    author: {
      '@type': 'Person',
      name: post.author.name,
    },
    publisher: {
      '@type': 'Organization',
      name: 'Naturaleza Sin Límites',
      logo: {
        '@type': 'ImageObject',
        url: absoluteUrl('/favicon.png'),
      },
    },
    datePublished: post.publishedAt,
    dateModified: post.publishedAt,
  };

  return (
    <>
      <Helmet>
        <title>{post.seo.metaTitle}</title>
        <meta name="description" content={post.seo.metaDescription} />
        
        {/* Open Graph */}
        <meta property="og:title" content={post.seo.metaTitle} />
        <meta property="og:description" content={post.seo.metaDescription} />
        <meta property="og:image" content={absoluteUrl(post.seo.ogImage || DEFAULT_OG_IMAGE)} />
        <meta property="og:type" content="article" />
        <meta property="og:url" content={absoluteUrl(`/blog/${post.slug}`)} />
        
        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={post.seo.metaTitle} />
        <meta name="twitter:description" content={post.seo.metaDescription} />
        <meta name="twitter:image" content={absoluteUrl(post.seo.ogImage || DEFAULT_OG_IMAGE)} />
        
        {/* Article metadata */}
        <meta property="article:published_time" content={post.publishedAt} />
        <meta property="article:author" content={post.author.name} />
        <meta property="article:section" content={post.category} />
        {post.tags.map((tag) => (
          <meta key={tag} property="article:tag" content={tag} />
        ))}
        
        <link rel="canonical" href={absoluteUrl(`/blog/${post.slug}`)} />
        
        {/* Structured Data */}
        <script type="application/ld+json">
          {JSON.stringify(structuredData)}
        </script>
      </Helmet>

      <div className="min-h-screen bg-background">
        <Navbar />

        <main className="pt-44 sm:pt-48 md:pt-32 lg:pt-40 pb-16 lg:pb-0">
          <BlogBreadcrumbs post={post} />
          {textMode ? (
            <>
              <BlogArticleHero post={post} />
              <div className="container mx-auto flex max-w-4xl justify-end px-4 pt-4">
                <Button variant="outline" size="sm" onClick={() => setTextMode(false)}>Ver como presentación</Button>
              </div>
              <BlogShareBar post={post} />
              <BlogArticleContent post={post} />
            </>
          ) : (
            <>
              <BlogPresentation post={post} onTextMode={() => setTextMode(true)} />
              <BlogShareBar post={post} />
            </>
          )}
          {relatedVideo && (
            <section className="container mx-auto max-w-4xl px-4 pb-12" aria-labelledby="video-relacionado">
              <h2 id="video-relacionado" className="mb-5 font-heading text-2xl font-bold text-foreground">Vídeo relacionado</h2>
              <YoutubeLitePlayer video={relatedVideo} />
            </section>
          )}
          <BlogAuthorBox author={post.author} />
          <BlogRelatedPosts currentPost={post} posts={posts} />
          <BlogCTA />
        </main>

        <Footer />
        <WhatsAppButton />
        <ScrollToTop />
      </div>
    </>
  );
}
