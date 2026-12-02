import { Outlet } from 'react-router-dom'

export function MenuLayout() {
  return (
    <div className="min-h-screen bg-[#F3F1EA]">
      <Outlet />
    </div>
  )
}
