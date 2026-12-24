/** Describes the page to search engines. "<" is escaped so that dish names can never close the script tag. */
const JsonLd = ({ data }) => (
  <script type='application/ld+json' dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
);

export default JsonLd;
