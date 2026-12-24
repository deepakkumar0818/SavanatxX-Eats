import PageTop from '../../../views/Pages/PageTop';
import GalleryView from '../../../views/Pages/GalleryView';

export const metadata = {
  title: 'Gallery',
  description: 'Our rooms, our food, our kitchen and the celebrations we host.',
  alternates: { canonical: '/gallery' },
};

export default function Page() {
  return (
    <>
      <PageTop title='Gallery' text='The rooms, the kitchen, the plates and the parties.' />
      <GalleryView />
    </>
  );
}
