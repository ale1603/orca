// Shape of each section's configuration, with made-up values: shown in the setup panel so nobody guesses the fields.
const pruebas = {
  group: 'example-group',
  epicsProjectId: 1,
  flowProjectIds: [2, 3],
  cycleLabels: ['to-review', 'reviewing', 'to-fix'],
  labels: {
    pendiente: 'to-review',
    probando: 'reviewing',
    devuelta: 'to-fix',
    listaParaMergear: 'to-merge',
    enPruebas: 'in-staging'
  },
  targetBranch: 'development',
  pipelineRef: 'master',
  hotfixBranchPrefix: 'hotfix/',
  noDevLabel: 'no-dev',
  qaLabelPrefix: 'QA: ',
  epicJobs: {
    probar: 'test-task',
    validar: 'validate-task',
    devolver: 'return-task',
    mergear: 'merge-task'
  },
  mrJobs: { probar: 'test-on-dev', deploy: ['deploy-dev'], validar: 'validate-before-merge' }
}

const entornos = {
  group: 'example-group',
  epicsProjectId: 1,
  defaultProjectIds: [2, 3],
  staleDays: 45,
  healthPaths: { 'example-group/api': '/health' },
  healthExpect: { 'example-group/api': 'Healthy' },
  mirrors: { 'example-group/web': { 'staging-b': 'staging' } }
}

export const SETUP_EXAMPLES = {
  pruebas: JSON.stringify(pruebas, null, 2),
  entornos: JSON.stringify(entornos, null, 2)
}
