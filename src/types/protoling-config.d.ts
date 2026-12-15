declare module 'virtual:protoling/config' {
  const config: {
    mode: 'full' | 'share'
    projects: string[]
    start: string
  }
  export default config
}
