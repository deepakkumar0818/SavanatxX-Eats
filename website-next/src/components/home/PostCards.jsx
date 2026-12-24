import Link from 'next/link';
import { formatPostDate } from '../../content/posts';
import Icon from '../Icon/Icon';

const PostCards = ({ posts, as: Heading = 'h3', wide = false }) => (
  <div className={`h-posts ${wide ? 'wide' : ''}`}>
    {posts.map(({ slug, title, date, image, imageAlt }) => (
      <article key={slug}>
        <img src={image} alt={imageAlt} width='1100' height='820' loading='lazy' />
        <time dateTime={date}>{formatPostDate(date)}</time>
        <Heading><Link href={`/blog/${slug}`}>{title}</Link></Heading>
        <span className='text-link' aria-hidden='true'>Read More <Icon name='arrow' size={18} /></span>
      </article>
    ))}
  </div>
);

export default PostCards;
