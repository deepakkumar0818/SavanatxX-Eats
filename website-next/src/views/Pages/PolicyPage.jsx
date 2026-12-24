import PageTop from './PageTop';

const PolicyPage = ({ title, intro, sections }) => (
  <>
    <PageTop title={title} text={intro} />
    <div className='section prose'>
      {sections.map(({ heading, text }) => (
        <section key={heading}>
          <h2>{heading}</h2>
          {text.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        </section>
      ))}
    </div>
  </>
);

export default PolicyPage;
