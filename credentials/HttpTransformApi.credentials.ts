import type {
  IAuthenticateGeneric,
  ICredentialTestRequest,
  ICredentialType,
  INodeProperties,
} from 'n8n-workflow';

export class HttpTransformApi implements ICredentialType {
  name = 'httpTransformApi';
  displayName = 'HTTP Transform API';
  documentationUrl = 'https://github.com/bck-stack/custom-n8n-integration-node#credentials';

  properties: INodeProperties[] = [
    {
      displayName: 'Base URL',
      name: 'baseUrl',
      type: 'string',
      default: '',
      placeholder: 'https://api.example.com',
      description: 'Base URL prepended to relative request paths',
    },
    {
      displayName: 'Auth Header Name',
      name: 'authHeaderName',
      type: 'string',
      default: 'Authorization',
    },
    {
      displayName: 'Auth Header Value',
      name: 'authHeaderValue',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      placeholder: 'Bearer your_token_here',
    },
    {
      displayName: 'Test Path',
      name: 'testPath',
      type: 'string',
      default: '/',
      description: 'Path requested (GET) when you click "Test" in n8n; must return 2xx for valid credentials',
    },
  ];

  authenticate: IAuthenticateGeneric = {
    type: 'generic',
    properties: {
      headers: {
        '={{$credentials.authHeaderName || "Authorization"}}': '={{$credentials.authHeaderValue}}',
      },
    },
  };

  test: ICredentialTestRequest = {
    request: {
      baseURL: '={{$credentials.baseUrl}}',
      url: '={{$credentials.testPath || "/"}}',
      method: 'GET',
    },
  };
}
