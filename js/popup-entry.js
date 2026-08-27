/* Ponto de entrada dos módulos ES do popup da extensão.
   As dependências transitivas (services/agents/parsers/ui) são resolvidas
   pelo próprio grafo de import de cada módulo. */
import './ui/popup-controller.js';
import './agents/conversation-agent.js';
