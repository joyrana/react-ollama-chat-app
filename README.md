## Using Ollama with Llama 3.2 Locally

You can run Llama 3.2 locally using [Ollama](https://ollama.com/). This is useful for local AI inference or development.

### 1. Install Ollama

Follow the instructions for your OS at [Ollama Downloads](https://ollama.com/download).

### 3. Run the Model

Start the Ollama server and run the model:

```sh
ollama run llama3.2
```

By default, Ollama serves a local API at `http://localhost:11434`.

## Starting the React App

After installing dependencies, you can start the development server with:

```sh
npm run dev
```

This will launch the React app locally, usually at [http://localhost:3000](http://localhost:3000) (or the port shown in your terminal).
```

> **Note:** For production, secure your Ollama endpoint and never expose it directly to the public internet.