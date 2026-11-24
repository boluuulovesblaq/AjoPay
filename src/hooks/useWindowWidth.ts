import { useState, useEffect } from 'react'

export function useWindowWidth(): number {
  const [width, setWidth] = useState<number>(() => window.innerWidth)

  useEffect(() => {
    const handler = () => setWidth(window.innerWidth)
    window.addEventListener('resize', handler)
    return () => window.removeEventListener('resize', handler)
  }, [])

  return width
}