import Events from '../../../views/Events/Events';
import { EVENT_TYPES } from '../../../content/events';

export const metadata = {
  title: 'Events and celebrations',
  description: 'Plan a birthday, anniversary, family gathering, private dinner or corporate event with us.',
  alternates: { canonical: '/events' },
};

export default async function Page({ searchParams }) {
  const { type } = await searchParams;
  const chosen = EVENT_TYPES.some(({ name }) => name === type) ? type : EVENT_TYPES[0].name;
  // The key starts the form again with the kind of event that was tapped
  return <Events key={chosen} type={chosen} />;
}
