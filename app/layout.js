import "./globals.css";
export const metadata = {
  title: "Service Pulse | Operations Dashboard",
  description:
    "A daily operational view of service usage, reliability and costs.",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
