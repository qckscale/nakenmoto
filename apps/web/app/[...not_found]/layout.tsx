export const metadata = {
  title: 'Sidan hittades inte | NakenMoto',
  description: 'Sidan du söker finns inte på NakenMoto.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="sv">
      <body>{children}</body>
    </html>
  )
}
