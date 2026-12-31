// Names each main page's own files in the HTML, so they load beside the app
// instead of after it has started. Everything still works without it: a file
// that isn't named here is loaded by its route, as before. They ask for low
// priority, so the styles and the app, which the first paint needs, come first.
const PAGES = [
  ['^/$', 'HomePage'],
  ['^/vocabulary/?$', 'VocabularyList'],
  ['^/vocabulary/.', 'VocabularyCategory'],
  ['^/words/.', 'VocabularyWordPage'],
  ['^/learning/?$', 'LearningPathPage'],
  ['^/learning/.', 'TopicWorkspacePage'],
  ['^/learn/.', 'LessonPage'],
];

export function filesForPage(bundle, page) {
  const chunks = Object.values(bundle).filter(item => item.type === 'chunk');
  const start = chunks.find(chunk => Object.keys(chunk.modules).some(id => id.endsWith(`/src/components/${page}.tsx`)));
  if (!start) throw new Error(`Route preload: ${page} is missing from the build`);
  const walk = (name, seen) => {
    if (seen.has(name) || !bundle[name]) return seen;
    seen.add(name);
    bundle[name].imports?.forEach(next => walk(next, seen));
    return seen;
  };
  const already = new Set();
  chunks.filter(chunk => chunk.isEntry).forEach(chunk => walk(chunk.fileName, already));
  const needed = [...walk(start.fileName, new Set())].filter(name => !already.has(name));
  const styles = needed.flatMap(name => [...(bundle[name].viteMetadata?.importedCss ?? [])]);
  return [...new Set([...styles, ...needed])];
}

export function routePreload() {
  return {
    name: 'route-preload',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        if (!bundle) return html;
        const names = [];
        const pages = PAGES.map(([address, page]) => [address, filesForPage(bundle, page).map(file => {
          const name = file.replace(/^assets\//, '');
          if (!names.includes(name)) names.push(name);
          return names.indexOf(name);
        })]);
        const script = `(function(f,p){for(var i=0;i<p.length;i++)if(new RegExp(p[i][0]).test(location.pathname)){p[i][1].forEach(function(n){var l=document.createElement('link'),c=/css$/.test(f[n]);l.rel=c?'preload':'modulepreload';if(c)l.as='style';else l.fetchPriority='low';l.crossOrigin='';l.href='/assets/'+f[n];document.head.appendChild(l)});break}})(${JSON.stringify(names)},${JSON.stringify(pages)})`;
        return html.replace('</head>', () => `<script>${script}</script></head>`);
      },
    },
  };
}
