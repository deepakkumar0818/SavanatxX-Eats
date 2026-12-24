import './FoodSkeleton.css';

/** Placeholder cards shown while the menu is loading. */
const FoodSkeleton = ({ count = 8 }) =>
  Array.from({ length: count }, (_, index) => (
    <div key={index} className="food-skeleton" aria-hidden="true">
      <div className="food-skeleton-image" />
      <div className="food-skeleton-line" />
      <div className="food-skeleton-line short" />
    </div>
  ));

export default FoodSkeleton;
