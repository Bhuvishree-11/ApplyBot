import Prism from './Prism.jsx'

/**
 * Full-viewport wrapper around the react-bits <Prism /> WebGL background.
 * Prism sizes itself to fill its parent, so we just need a fixed,
 * full-screen container behind the rest of the app content.
 */
export default function PrismBackground() {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
      }}
    >
      <Prism
        height={4.5}
        baseWidth={5}
        animationType="hover"
        glow={0.7}
        noise={0.2}
        transparent
        scale={3.1}
        hueShift={100}
        colorFrequency={1.1}
        hoverStrength={1.5}
        inertia={0.06}
        bloom={0.5}
        timeScale={0.8}
      />
    </div>
  )
}