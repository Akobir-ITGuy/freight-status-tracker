import { redirect } from 'next/navigation'

// Trucks now live inside the Trucks section of each role's page; this old standalone page is retired.
export default function TrucksRedirect() {
  redirect('/')
}
