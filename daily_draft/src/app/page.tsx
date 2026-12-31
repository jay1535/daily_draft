export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-center">
      <h1 className="text-5xl font-bold tracking-tight sm:text-7xl">
        <span className="text-gray-400">Daily</span> <span className="text-orange-500">Draft</span>
        
       
      </h1>
      <h2 className="mt-4 text-xl font-medium tracking-wide text-zinc-400 sm:text-2xl">
         
        <span className="text-orange-500">Coming</span>
        <span className="text-gray-500">   Soon</span>
        
        <span className="text-gray-400">  ..</span>
        <span className="text-orange-500">..</span>
      </h2>
    </main>
  );
}