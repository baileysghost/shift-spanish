import config from 'eslint-config-next/core-web-vitals';
const configList=[...config,{rules:{'react-hooks/set-state-in-effect':'off','react-hooks/refs':'off','react-hooks/purity':'off','react-hooks/preserve-manual-memoization':'off','react/no-unescaped-entities':'off'}},{ignores:['.next/**','public/sw.js']}];
export default configList;
