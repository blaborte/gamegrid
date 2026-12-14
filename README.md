# GameGrid on AWS: capstone setup

App: Node.js (Express) serves the store and an API; MySQL on RDS stores orders.
Port 3000. Health check path: `/health` (does not touch the database, so instances stay healthy if RDS fails over).

## Endpoints
- `/` the store (footer shows the instance ID and AZ that served you)
- `/health` returns ok (ALB health check)
- `/health/db` checks the RDS connection
- `/api/info` instance ID and AZ
- `/api/burn` burns ~300 ms of CPU (use this for the scaling demo)
- `POST /api/orders` saves an order. `GET /api/orders` shows the last 10 (proof the data is in RDS)

## Build order
1. **VPC**: 2 AZs. Per AZ: 1 public subnet, 1 private app subnet, 1 private DB subnet. Internet gateway on the public route table.
2. **Security groups** (chain them):
   - `alb-sg`: inbound 80 from anywhere.
   - `app-sg`: inbound 3000 from `alb-sg` only.
   - `db-sg`: inbound 3306 from `app-sg` only.
3. **RDS MySQL**: Multi-AZ, DB subnet group = the two private DB subnets, `db-sg`, not public. Set initial database name `gamegrid`, user `admin`.
4. **Build instance**: launch Amazon Linux 2023 in a public subnet (it needs internet for installs), upload this folder, then:
   `sudo bash setup-instance.sh`
   Create an AMI from it, then terminate the build instance.
5. **Target group**: HTTP 3000, health check path `/health`. Then the ALB in the two public subnets with an HTTP 80 listener forwarding to it.
6. **Launch template**: the AMI, `app-sg`, instance type t3.micro, and the User data from `launch-template-userdata.sh` (fill in your RDS endpoint and password).
7. **Auto Scaling group**: launch template above, private app subnets in both AZs, attach the target group, ELB health checks on. Min 2 / desired 2 / max 4. Add a target tracking policy: average CPU 50%.
8. Open the ALB DNS name. The footer should show an instance ID.

Private instances need no internet because everything is in the AMI. If you skip the AMI, you need a NAT gateway.

## Demo script
1. Refresh the ALB URL several times and show the instance ID changing (ALB distributing traffic).
2. Add items to the cart and place an order. The toast shows the order number.
3. Open `/api/orders` to show the saved row and which instance wrote it.
4. Run a load test from your laptop or CloudShell (replace the URL):
   `hey -z 8m -c 40 http://YOUR-ALB-DNS/api/burn`
   (no `hey`? `ab -t 480 -c 40 http://YOUR-ALB-DNS/api/burn`)
5. Show CloudWatch: CPU crosses 50% and the alarm goes to In alarm.
6. Show the ASG Activity tab: new instances launch (up to 4). In the target group they go initial, then healthy.
7. Refresh the site again: more instance IDs appear in the rotation.
8. Stop the load. Scale-in takes a few minutes.
9. Optional: reboot the RDS instance with failover, then place another order to show it still works.

## Troubleshooting
- Targets unhealthy: check `app-sg` allows 3000 from `alb-sg`, and `curl localhost:3000/health` on the instance.
- Orders fail with "database unavailable": check `db-sg` allows 3306 from `app-sg`, and the endpoint and password in User data. Look at `journalctl -u gamegrid`.
- CPU never rises: raise `-c` (concurrency) or use a bigger load test; one Node process uses roughly one core.
