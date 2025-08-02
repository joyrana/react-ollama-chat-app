import { createFileRoute } from '@tanstack/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import OllamaChatTanstack from '../components/ai/ai-chat'


export const Route = createFileRoute('/')({
  component: App
})

const client = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={client}>
      <OllamaChatTanstack />
    </QueryClientProvider>
  );
}