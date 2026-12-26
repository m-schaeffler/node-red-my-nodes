module.exports = function(RED) {

    function PredictionTimerNode(config) {
        RED.nodes.createNode(this,config);
        var node    = this;
        var context = this.context();
        this.predConfig = RED.nodes.getNode( config.predConfig );
        this.cyclicTime = Number( config.cyclicTime ?? 30 ) * 1000;
        this.timCyclic  = setInterval( onCyclic, this.cyclicTime );
        this.data = node?.predConfig?.getDayTime() ?? {day:null,time:null};

        /*
        node.on('input', function(msg,send,done) {
            done();
        });
        */

        function onCyclic()
        {
            const {day,time} = node.predConfig.getDayTime();

            if( node.data.time != time )
            {
                node.data.time = time;
                node.send( { topic: "cyclic" } );
            }

            if( node.data.day != day )
            {
                node.data.day = day;
                node.send( { topic: "newDay" } );
            }
        }

        node.on('close', function() {
            clearInterval( node.timCyclic );
        });
    }

    RED.nodes.registerType( "predictionTimer", PredictionTimerNode );
}
