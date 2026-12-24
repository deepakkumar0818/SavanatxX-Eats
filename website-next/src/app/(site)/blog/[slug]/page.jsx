import Link from 'next/link';
import { notFound } from 'next/navigation';
import JsonLd from '../../../../components/JsonLd';
import PostCards from '../../../../components/home/PostCards';
import SectionTop from '../../../../components/home/SectionTop';
import { restaurant } from '../../../../config/restaurant';
import { POSTS, formatPostDate } from '../../../../content/posts';
import { SITE_URL } from '../../../../utils/siteUrl';

const findPost = async (params) => {
  const { slug } = await params;
  return POSTS.find((post) => post.slug === slug) ?? notFound();
};

export const generateStaticParams = () => POSTS.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }) {
  const { slug, title, summary, image } = await findPost(params);
  return { title, description: summary, alternates: { canonical: `/blog/${slug}` }, openGraph: { type: 'article', images: [image] } };
}

export default async function Page({ params }) {
  const post = await findPost(params);
  return (
    <>
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: post.title, datePublished: post.date,
        image: `${SITE_URL}${post.image}`, author: { '@type': 'Organization', name: restaurant.name },
      }} />
      <article>
        <header className='post-top'>
          <time dateTime={post.date}>{formatPostDate(post.date)}</time>
          <h1>{post.title}</h1>
        </header>
        <img className='post-photo' src={post.image} alt={post.imageAlt} width='1100' height='820' />
        <div className='prose'>
          {post.sections.map(({ heading, text }, index) => (
            <section key={index}>
              {heading && <h2>{heading}</h2>}
              {text.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </section>
          ))}
          <Link href={post.link.href} className='ui-btn'>{post.link.label}</Link>
        </div>
      </article>
      <section className='section'>
        <SectionTop title='More From Our Kitchen'><Link href='/blog' className='text-link'>All posts</Link></SectionTop>
        <PostCards posts={POSTS.filter(({ slug }) => slug !== post.slug)} />
      </section>
    </>
  );
}
