// A small Builder pack for the tests: a laptop asks a web server for a page,
// then the server finds its folder, a firewall sits between them, and DNS
// names the server. It passes every check in src/lib/builder_check.mjs, so a
// test can break one thing in a fresh copy and expect exactly that problem.
// Each call returns a new pack, since the rules hold functions and a copy by
// structuredClone would drop them.

const is = (ref, want) => (get) => get(ref) === want;
const same = (a, b) => (get) => get(a) === get(b);
const LEARN = [{ label: 'Web Servers', href: '/docs/web_servers/' }];

// The laptop's request to the server, shared by the first two scenarios.
const http = () => ({
  id: 'l_http', from: 'client', to: 'server', ok: 'The laptop reaches the web server.',
  rules: [
    { uses: ['client.host'], test: is('client.host', 'web1'), why: 'No host answers to that name. The web server is web1.' },
    { uses: ['client.port', 'server.port'], test: same('client.port', 'server.port'), why: 'The laptop asks on a port the server does not listen on.', err: 'curl: (7) Failed to connect' },
  ],
});

const laptop = (extra = {}) => ({ id: 'client', kind: 'Laptop', name: 'dev-laptop', x: 1, y: 1, fixed: true, yaml: 'curl http://{{host}}:{{port}}/', options: { host: ['web1', 'web2'], port: ['80', '8080'] }, ...extra });
const givenLaptop = () => laptop({ given: { host: 'web1', port: '80' }, options: {} });

export function webPack() {
  return {
    key: 'web_basics',
    title: 'Web Basics',
    blurb: 'Connect a laptop to a web server: names, ports, folders and a firewall in between.',
    order: 1,
    topics: ['web_servers'],
    scenarios: [
      {
        key: 'reach',
        title: 'Reach the Web Server',
        goal: 'The laptop gets the home page from web1.',
        story: 'A new web server is up, and nobody has reached it yet.',
        facts: ['The web server is named web1.', 'It listens on port 80.'],
        success: 'The page loads. The laptop and the server agree on the name and the port.',
        stdout: ['HTTP/1.1 200 OK'],
        learn: LEARN,
        parts: [
          laptop(),
          { id: 'server', kind: 'Server', name: 'web1', x: 2, y: 1, yaml: 'listen: {{port}}\nroot: /srv/www', options: { port: ['80', '443'] } },
        ],
        links: [http()],
        route: ['l_http'],
        solution: { 'client.host': 'web1', 'client.port': '80', 'server.port': '80' },
      },
      {
        key: 'folder',
        title: 'Serve the Right Folder',
        goal: 'The server sends the pages from the folder that holds them.',
        story: 'The server answers now, but with an empty listing.',
        facts: ['The pages sit in /srv/www.'],
        success: 'The server finds its pages and sends the home page.',
        learn: LEARN,
        parts: [
          givenLaptop(),
          { id: 'server', kind: 'Server', name: 'web1', x: 2, y: 1, yaml: 'listen: {{port}}\nroot: {{root}}', given: { port: '80' }, options: { root: ['/srv/www', '/var/www'] } },
          { id: 'files', kind: 'Disk', name: 'www-data', x: 3, y: 1, yaml: 'path: {{path}}', options: { path: ['/srv/www', '/tmp'] } },
        ],
        links: [
          http(),
          { id: 'l_root', from: 'server', to: 'files', ok: 'The server reads its pages from the disk.', rules: [
            { uses: ['server.root', 'files.path'], test: same('server.root', 'files.path'), why: 'The server looks in a folder that holds no pages.' },
          ] },
        ],
        route: ['l_http', 'l_root'],
        solution: { 'server.root': '/srv/www', 'files.path': '/srv/www' },
      },
      {
        key: 'firewall',
        title: 'Open the Firewall',
        goal: 'The firewall lets web traffic through to web1 and nothing else.',
        story: 'A firewall now stands between the laptop and the server.',
        facts: ['The server listens on port 80.', 'The firewall forwards to one host, web1.'],
        success: 'The firewall passes the request, and the page loads.',
        learn: LEARN,
        parts: [
          givenLaptop(),
          { id: 'fw', kind: 'Firewall', name: 'edge-fw', x: 2, y: 1, yaml: 'allow: tcp/{{port}}\nforward: {{target}}', options: { port: ['80', '22'], target: ['web1', 'web2'] } },
          { id: 'server', kind: 'Server', name: 'web1', x: 3, y: 1, fixed: true, yaml: 'listen: {{port}}', given: { port: '80' }, options: {} },
        ],
        links: [
          { id: 'l_fw', from: 'client', to: 'fw', ok: 'The firewall lets the request in.', rules: [
            { uses: ['fw.port', 'server.port'], test: same('fw.port', 'server.port'), why: 'The firewall drops traffic to the port the server listens on.' },
          ] },
          { id: 'l_pass', from: 'fw', to: 'server', ok: 'The firewall forwards the request to the server.', rules: [
            { uses: ['fw.target'], test: is('fw.target', 'web1'), why: 'The firewall forwards to a host that does not exist.' },
          ] },
        ],
        route: ['l_fw', 'l_pass'],
        solution: { 'fw.port': '80', 'fw.target': 'web1' },
      },
      {
        key: 'dns',
        title: 'Name the Server in DNS',
        goal: 'The laptop finds the server by its public name.',
        story: 'People use www.example.com, not the host name.',
        facts: ['The public name is www.example.com.', 'The server has the address 10.0.0.5.'],
        success: 'The name resolves to the server, and the page loads.',
        learn: LEARN,
        parts: [
          laptop({ yaml: 'curl http://{{host}}/', given: { host: 'www.example.com' }, options: {} }),
          { id: 'zone', kind: 'DNS', name: 'example-zone', x: 2, y: 1, yaml: 'name: {{name}}\naddress: {{addr}}', options: { name: ['www.example.com', 'mail.example.com'], addr: ['10.0.0.5', '10.0.0.9'] } },
          { id: 'server', kind: 'Server', name: 'web1', x: 3, y: 1, fixed: true, yaml: 'address: 10.0.0.5', options: {} },
        ],
        links: [
          { id: 'l_lookup', from: 'client', to: 'zone', ok: 'The zone answers for the name.', rules: [
            { uses: ['zone.name'], test: is('zone.name', 'www.example.com'), why: 'No record answers for the name the laptop asks for.' },
          ] },
          { id: 'l_addr', from: 'zone', to: 'server', ok: 'The record points at the server.', rules: [
            { uses: ['zone.addr'], test: is('zone.addr', '10.0.0.5'), why: 'The record points at an address where no server answers.' },
          ] },
        ],
        route: ['l_lookup', 'l_addr'],
        solution: { 'zone.name': 'www.example.com', 'zone.addr': '10.0.0.5' },
      },
    ],
  };
}
