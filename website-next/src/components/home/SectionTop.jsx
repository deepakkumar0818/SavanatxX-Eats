/** Heading of a section: title, one line of text, and an optional link or button on the right. */
const SectionTop = ({ id, title, text, centered = false, as: Heading = 'h2', children }) => (
  <div className={`section-top ${centered ? 'centered' : ''}`}>
    <div>
      <Heading id={id}>{title}</Heading>
      {text && <p>{text}</p>}
    </div>
    {children}
  </div>
);

export default SectionTop;
