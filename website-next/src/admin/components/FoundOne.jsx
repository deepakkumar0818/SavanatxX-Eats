import Link from 'next/link'

/** Shown when a search result opened a page with just that one entry. */
const FoundOne = ({ href }) => (
  <p className='found-one'>Showing one search result. <Link href={href}>Show all</Link></p>
)

export default FoundOne
