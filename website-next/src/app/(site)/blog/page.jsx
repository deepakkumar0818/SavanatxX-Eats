import PageTop from '../../../views/Pages/PageTop';
import PostCards from '../../../components/home/PostCards';
import { POSTS } from '../../../content/posts';

export const metadata = {
  title: 'From our kitchen',
  description: 'Notes on food, coffee and good evenings from The Coterie House.',
  alternates: { canonical: '/blog' },
};

export default function Page() {
  return (
    <>
      <PageTop title='From Our Kitchen' text='Notes on food, coffee and good evenings.' />
      <div className='section'><PostCards posts={POSTS} as='h2' wide /></div>
    </>
  );
}
