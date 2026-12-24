'use client';

/** Shown when a page could not be prepared, for example while the database is not reachable. */
export default function ErrorPage({ retry }) {
  return (
    <div className='section'>
      <div className='empty-note' role='alert'>
        <h1>This page could not be loaded</h1>
        <p>Please check your connection and try again.</p>
        <button type='button' className='ui-btn' onClick={() => retry()}>Try again</button>
      </div>
    </div>
  );
}
