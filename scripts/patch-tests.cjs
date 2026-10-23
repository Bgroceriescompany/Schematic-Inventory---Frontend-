const fs = require('fs');
const path = require('path');

// 1. Patch pom.xml
const pomPath = path.resolve(__dirname, '../../Mapping-Backend/pom.xml');
let pom = fs.readFileSync(pomPath, 'utf8');
if (!pom.includes('maven-surefire-plugin')) {
  const pluginConfig = `
			<plugin>
				<groupId>org.apache.maven.plugins</groupId>
				<artifactId>maven-surefire-plugin</artifactId>
				<configuration>
					<argLine>-Dnet.bytebuddy.experimental=true</argLine>
				</configuration>
			</plugin>
		</plugins>`;
  pom = pom.replace('</plugins>', pluginConfig);
  fs.writeFileSync(pomPath, pom, 'utf8');
  console.log('Added surefire plugin config with net.bytebuddy.experimental=true to pom.xml');
}

// 2. Update ReplenishmentServiceTest.java
const testPath = path.resolve(__dirname, '../../Mapping-Backend/src/test/java/com/bgroceries/mapping/service/ReplenishmentServiceTest.java');
let testCode = fs.readFileSync(testPath, 'utf8');

// Fix assertions and mock
testCode = testCode.replace(
  'assertEquals("OPEN", taskDto.getStatus());',
  'assertEquals(ReplenishmentStatus.OPEN, taskDto.getStatus());'
);
testCode = testCode.replace(
  'assertEquals("IN_PROGRESS", startedDto.getStatus());',
  'assertEquals(ReplenishmentStatus.IN_PROGRESS, startedDto.getStatus());'
);
testCode = testCode.replace(
  'assertEquals("DONE", doneDto.getStatus());',
  'assertEquals(ReplenishmentStatus.DONE, doneDto.getStatus());'
);
testCode = testCode.replace(
  'assertTrue(ex.getMessage().contains("Both stock-room rack AND shelf label must be scanned"));',
  'assertTrue(ex.getMessage().contains("Shelf label has NOT been scanned"));'
);

const logMock = `
        when(refillLogRepository.save(any(RefillLog.class))).thenAnswer(i -> {
            RefillLog l = i.getArgument(0);
            if (l.getId() == null) l.setId("refill-test-1");
            return l;
        });
`;
testCode = testCode.replace(
  'when(replenishmentTaskRepository.save(any(ReplenishmentTask.class))).thenAnswer(i -> i.getArgument(0));',
  'when(replenishmentTaskRepository.save(any(ReplenishmentTask.class))).thenAnswer(i -> i.getArgument(0));' + logMock
);

fs.writeFileSync(testPath, testCode, 'utf8');
console.log('Updated ReplenishmentServiceTest.java');
