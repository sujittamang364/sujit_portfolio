import { useCallback, useEffect, useRef, useState } from 'react';
export default function ProjectCard({ project, onOpen }) {
  const containerRef = useRef(null);
  const cursorRef = useRef(null);
  const posRef = useRef({ x: 0, y: 0, tx: 0, ty: 0, active: false });
  const rafRef = useRef(null);
  const [isHovered, setIsHovered] = useState(false);

  const animateCursor = useCallback(() => {
    const state = posRef.current;
    const node = cursorRef.current;

    if (node) {
      // Responsive lerp for smooth, lag-free tracking.
      state.x += (state.tx - state.x) * 0.24;
      state.y += (state.ty - state.y) * 0.24;
      node.style.transform = `translate3d(${state.x}px, ${state.y}px, 0) translate(-50%, -50%)`;
    }

    const dx = Math.abs(state.tx - state.x);
    const dy = Math.abs(state.ty - state.y);

    if (state.active || dx > 0.2 || dy > 0.2) {
      rafRef.current = requestAnimationFrame(animateCursor);
    } else {
      rafRef.current = null;
    }
  }, []);

  const startLoop = useCallback(() => {
    if (rafRef.current == null) {
      rafRef.current = requestAnimationFrame(animateCursor);
    }
  }, [animateCursor]);

  useEffect(() => {
    return () => {
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const getRelativeCoords = (event) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const handlePointerEnter = (event) => {
    if (event.pointerType !== 'mouse') return;
    const { x, y } = getRelativeCoords(event);
    posRef.current = { x, y, tx: x, ty: y, active: true };
    if (cursorRef.current) {
      cursorRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    }
    setIsHovered(true);
    startLoop();
  };

  const handlePointerMove = (event) => {
    if (event.pointerType !== 'mouse') return;
    const { x, y } = getRelativeCoords(event);
    posRef.current.tx = x;
    posRef.current.ty = y;
    if (!posRef.current.active) {
      posRef.current.x = x;
      posRef.current.y = y;
      posRef.current.active = true;
      setIsHovered(true);
    }
    startLoop();
  };

  const handlePointerLeave = () => {
    posRef.current.active = false;
    setIsHovered(false);
  };

  return (
    <article className="project-card">
      <button
        ref={containerRef}
        type="button"
        className="project-media-button"
      onClick={() => {
  const url = project.link?.trim();

  if (url) {
    window.open(url, '_blank', 'noopener,noreferrer');
  } else {
    onOpen(project);
  }
}}
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        aria-label={`View ${project.title} ${project.category} details`}
      >
        <img
          src={project.image}
          alt={project.alt}
          className="project-media-img"
          loading="eager"
          decoding="async"
        />

        <span
          ref={cursorRef}
          className={`project-cursor-btn${isHovered ? ' is-visible' : ''}`}
          aria-hidden="true"
        >
          <span>View Project</span>
          <svg
            className="project-cursor-arrow"
            width="16"
            height="14"
            viewBox="0 0 16 14"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M1 7H14.5M14.5 7L9 1.5M14.5 7L9 12.5"
              stroke="#000000"
              strokeWidth="1.5"
              strokeLinecap="square"
            />
          </svg>
        </span>
      </button>

      <div className="project-meta">
        <time className="project-date">{project.date}</time>
        <div className="project-title-row">
          <span className="project-title">{project.title}</span>
          <span className="project-dot" aria-hidden="true" />
          <span className="project-category">{project.category}</span>
        </div>

        {project.showPointsBelow && Array.isArray(project.points) && project.points.length > 0 && (
          <ul className="project-below-points" aria-label={`${project.title} highlights`}>
            {project.points.map((point, idx) => (
              <li key={`${project.id}-pt-${idx}`} className="project-below-point">
                {point}
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}


